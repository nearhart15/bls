/*
 * Copyright (c) 2025. Bindul Bhowmik
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import type {FC} from "react";
import Card from "react-bootstrap/Card";
import {CardBody, CardHeader, Container} from "react-bootstrap";
import {Link,useNavigate,useLocation} from "react-router";
import {ExclamationTriangle} from "react-bootstrap-icons";

const NoPage :FC = () => {
    const navigate=useNavigate();
    const {key}=useLocation();
    const canGoBack=key!=="default"&&Number((window.history.state as {idx?:number}|null)?.idx)>0;
    return (
        <>
            <Container fluid={true} className="d-flex justify-content-center py-4 px-3 mx-auto">
                <Card border="danger" style={{width: "80%"}}>
                    <CardHeader className="bg-danger text-white">
                        <div className="fs-5">
                            <span className="fw-bold me-auto">404</span>
                            <span className="float-end"><ExclamationTriangle/></span>
                        </div>
                    </CardHeader>
                    <CardBody>
                        <div className="text-danger text-center">
                            We couldn’t find that page.
                            {canGoBack&&<button className="btn btn-primary d-block d-md-none mx-auto mt-3" onClick={()=>{void navigate(-1);}}>Go back</button>}
                            <nav className={(canGoBack?"d-none d-md-flex":"d-flex")+" flex-wrap gap-3 justify-content-center mt-3"}><Link to="/">Home</Link><Link to="/player">Players</Link><Link to="/beer-league">Standings</Link></nav>
                        </div>
                    </CardBody>
                </Card>
            </Container>
        </>
    )
};

export default NoPage;