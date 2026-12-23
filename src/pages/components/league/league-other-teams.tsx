import {TeamLogo} from "../team-logo";
/*
 * Copyright (c) 2025. Bindul Bhowmik
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 *  Unless required by applicable law or agreed to in writing, software
 *  distributed under the License is distributed on an "AS IS" BASIS,
 *  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *  See the License for the specific language governing permissions and
 *  limitations under the License.
 */

import {useState, type FC, type ReactNode} from "react";
import {Card, CardBody, CardHeader, Col, Container, Row, Table} from "react-bootstrap";

import type {LeagueDetails} from "../../../data/league/league-details";
import Loader from "../loader";

interface OtherTeamsProps {
    leagueDetails: LeagueDetails | null;
    leagueDetailsLoading: boolean;
    children?: ReactNode;
}
const OtherTeams: FC<OtherTeamsProps> = ({leagueDetails, leagueDetailsLoading, children}) => {
    const [search,setSearch]=useState("");
    const term=search.trim().toLowerCase().replace(/^#/,"");
    const matches=leagueDetails?.otherTeams?.filter(team=> term.split(/\s+/).every(word=>String(team.number)===word||[team.name,...(team.players??[])].join(" ").toLowerCase().includes(word)));
    return (
        <>
            <Card border="primary" className="mt-2 mb-2 mx-0 px-0">
                <CardHeader className="px-2">Other League Teams</CardHeader>
                {/*Still Loading*/}
                {leagueDetailsLoading && <div className="card-body"><Loader/></div>}
                {leagueDetails?.otherTeams &&
                    <CardBody className="px-2">
                        <Container fluid>
                            <p>Coverage usually includes only opponents of our tracked teams.</p>
                            <input type="search" className="form-control" placeholder="Team number, name or bowler" aria-label="Search opponents" value={search} onChange={e=>{setSearch(e.target.value);}}/>
                            {!matches?.length && <p role="status">No matching teams. <button className="btn btn-link" onClick={()=>{setSearch("");}}>Clear search</button></p>}
                            <Table className="table-responsive-sm">
                                <thead>
                                    <tr>
                                        <th>Div</th>
                                        <th>#</th>
                                        <th>Name</th>
                                        <th>Players</th>
                                    </tr>
                                </thead>
                                <tbody>
                                {matches?.map(otherTeam => (
                                    <tr key={"ot-" + otherTeam.number.toString()}>
                                        <td>{otherTeam.division}</td>
                                        <td>{otherTeam.number}</td>
                                        <td><TeamLogo name={otherTeam.name}/>{otherTeam.name}</td>
                                        <td>
                                            <Container fluid>
                                                <Row>
                                                    {otherTeam.players?.map((player, i) => (
                                                        <Col md={3} className="px-0" key={"pl-" + otherTeam.number.toString() + "-" + i.toString()}>{player}</Col>
                                                    ))}
                                                </Row>
                                            </Container>
                                        </td>
                                    </tr>
                                ))}
                                </tbody>
                            </Table>
                        </Container>
                    </CardBody>
                }
            </Card>
            {children}
        </>
    );
}

export default OtherTeams;